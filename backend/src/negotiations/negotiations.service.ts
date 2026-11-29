import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ListingMode,
  ListingStatus,
  NegotiationStatus,
  NegotiationType,
} from '../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  CreatePurchaseDto,
  CreateTradeDto,
} from './dto/create-negotiation.dto.js';

/** Centraliza as regras transacionais para compras e propostas de troca. */
@Injectable()
export class NegotiationsService {
  /** @param prisma - Cliente de banco de dados injetado pelo NestJS. */
  constructor(private readonly prisma: PrismaService) {}
  /**
   * Reserva um anúncio de venda e cria a negociação de compra.
   *
   * @param buyerId - Identificador do comprador autenticado.
   * @param dto - Identificador do anúncio que será comprado.
   * @returns Negociação pendente criada para os participantes.
   * @throws {BadRequestException} Quando o comprador tenta comprar o próprio anúncio ou ele já não está disponível.
   * @throws {NotFoundException} Quando o anúncio não existe ou não está disponível para venda.
   */
  async purchase(buyerId: string, dto: CreatePurchaseDto) {
    const listing = await this.availableListing(
      dto.listingId,
      ListingMode.SALE,
    );
    if (listing.ownerId === buyerId)
      throw new BadRequestException('Você não pode comprar o próprio anúncio.');
    const negotiation = await this.prisma.$transaction(async (tx) => {
      const reservation = await tx.listing.updateMany({
        where: { id: listing.id, status: ListingStatus.AVAILABLE },
        data: { status: ListingStatus.RESERVED },
      });
      if (reservation.count === 0)
        throw new BadRequestException('Anúncio indisponível.');
      return tx.negotiation.create({
        data: {
          listingId: listing.id,
          type: NegotiationType.SALE,
          status: NegotiationStatus.PENDING,
          participants: {
            create: [{ userId: buyerId }, { userId: listing.ownerId }],
          },
          auditEvents: {
            create: {
              actorId: buyerId,
              action: 'SALE_PROPOSED',
              entityType: 'Negotiation',
              entityId: listing.id,
            },
          },
        },
      });
    });
    return negotiation;
  }
  /**
   * Cria uma proposta de troca e marca ambos os anúncios como em negociação.
   *
   * @param requesterId - Identificador do usuário que propõe a troca.
   * @param dto - Identificadores dos anúncios e mensagem opcional.
   * @returns Negociação criada com os dados da oferta.
   * @throws {BadRequestException} Quando os anúncios são iguais ou algum não pode ser reservado.
   * @throws {ForbiddenException} Quando a oferta não envolve um anúncio próprio e outro de terceiro.
   * @throws {NotFoundException} Quando um anúncio está ausente, indisponível ou incompatível com a modalidade.
   */
  async trade(requesterId: string, dto: CreateTradeDto) {
    if (dto.listingId === dto.offeredListingId)
      throw new BadRequestException('Os anúncios devem ser distintos.');
    const requested = await this.availableListing(
      dto.listingId,
      ListingMode.TRADE,
    );
    const offered = await this.availableListing(dto.offeredListingId);
    if (requested.ownerId === requesterId || offered.ownerId !== requesterId)
      throw new ForbiddenException(
        'A troca deve envolver um anúncio próprio e outro usuário.',
      );
    return this.prisma.$transaction(async (tx) => {
      await tx.listing.updateMany({
        where: {
          id: { in: [requested.id, offered.id] },
          status: ListingStatus.AVAILABLE,
        },
        data: { status: ListingStatus.IN_NEGOTIATION },
      });
      return tx.negotiation.create({
        data: {
          listingId: requested.id,
          type: NegotiationType.TRADE,
          participants: {
            create: [{ userId: requesterId }, { userId: requested.ownerId }],
          },
          tradeOffer: {
            create: { offeredListingId: offered.id, message: dto.message },
          },
          auditEvents: {
            create: {
              actorId: requesterId,
              action: 'TRADE_PROPOSED',
              entityType: 'Negotiation',
              entityId: requested.id,
            },
          },
        },
        include: { tradeOffer: true },
      });
    });
  }
  /**
   * Aceita ou recusa uma proposta de venda ou troca como proprietário.
   *
   * @param ownerId - Identificador do proprietário que decide a proposta.
   * @param id - Identificador da negociação.
   * @param accept - `true` para aceitar ou `false` para recusar.
   * @returns Negociação atualizada após a decisão e seus efeitos transacionais.
   * @throws {NotFoundException} Quando a negociação não existe.
   * @throws {ForbiddenException} Quando quem decide não é o proprietário.
   * @throws {BadRequestException} Quando a negociação não está pendente ou falta WhatsApp para aceitar.
   * @throws {ConflictException} Quando outra decisão altera a proposta primeiro.
   */
  async decide(ownerId: string, id: string, accept: boolean) {
    const negotiation = await this.prisma.negotiation.findUnique({
      where: { id },
      include: { listing: true, tradeOffer: true, participants: true },
    });
    if (!negotiation) throw new NotFoundException('Negociação não encontrada.');
    if (negotiation.listing.ownerId !== ownerId)
      throw new ForbiddenException(
        'Somente o proprietário pode decidir a proposta.',
      );
    if (negotiation.status !== NegotiationStatus.PENDING)
      throw new BadRequestException('Esta negociação não pode ser decidida.');
    if (accept) {
      const owner = await this.contactProfile(ownerId);
      if (!owner.whatsappNumber)
        throw new BadRequestException(
          'Cadastre seu WhatsApp em Minha conta antes de aceitar uma proposta.',
        );
    }
    return this.prisma.$transaction(async (tx) => {
      const decision = await tx.negotiation.updateMany({
        where: { id, status: NegotiationStatus.PENDING },
        data: {
          status: accept
            ? NegotiationStatus.APPROVED
            : NegotiationStatus.REJECTED,
        },
      });
      if (decision.count !== 1)
        throw new ConflictException('Esta proposta já foi respondida.');
      if (negotiation.tradeOffer)
        await tx.tradeOffer.update({
          where: { negotiationId: id },
          data: { status: accept ? 'ACCEPTED' : 'REJECTED' },
        });
      await tx.auditEvent.create({
        data: {
          actorId: ownerId,
          negotiationId: id,
          action: `${negotiation.type}_${accept ? 'ACCEPTED' : 'REJECTED'}`,
          entityType: 'Negotiation',
          entityId: id,
        },
      });
      if (!accept)
        await tx.listing.updateMany({
          where: {
            id: {
              in: [
                negotiation.listingId,
                ...(negotiation.tradeOffer
                  ? [negotiation.tradeOffer.offeredListingId]
                  : []),
              ],
            },
          },
          data: { status: ListingStatus.AVAILABLE },
        });
      return tx.negotiation.findUniqueOrThrow({ where: { id } });
    });
  }
  /**
   * Lista propostas de venda e troca das quais o usuário participa.
   *
   * @param userId - Identificador do participante.
   * @returns Resumo das propostas em ordem decrescente de criação.
   */
  listPurchases(userId: string) {
    return this.prisma.negotiation.findMany({
      where: { participants: { some: { userId } } },
      select: {
        id: true,
        type: true,
        status: true,
        listing: {
          select: { ownerId: true, book: { select: { title: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Retorna uma negociação apenas para um de seus participantes.
   *
   * @param userId - Identificador do participante que consulta a negociação.
   * @param id - Identificador da negociação.
   * @returns Negociação, anúncios relacionados, eventos e sinalizador `canContact`.
   * @throws {NotFoundException} Quando a negociação não existe ou não pertence ao usuário.
   */
  async findOneForParticipant(userId: string, id: string) {
    const negotiation = await this.prisma.negotiation.findFirst({
      where: { id, participants: { some: { userId } } },
      include: {
        listing: {
          include: { book: true, owner: { select: { id: true, name: true } } },
        },
        tradeOffer: {
          include: {
            offeredListing: {
              include: {
                book: true,
                owner: { select: { id: true, name: true } },
              },
            },
          },
        },
        auditEvents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!negotiation) throw new NotFoundException('Negociação não encontrada.');
    return {
      ...negotiation,
      canContact:
        negotiation.status === NegotiationStatus.APPROVED &&
        negotiation.listing.ownerId !== userId &&
        negotiation.auditEvents.some(
          (event) =>
            event.actorId === negotiation.listing.ownerId &&
            ['SALE_ACCEPTED', 'TRADE_ACCEPTED'].includes(event.action),
        ),
    };
  }

  /**
   * Consulta somente o contato da própria sessão. Não é exposto pelo catálogo.
   *
   * @param userId - Identificador do titular da conta.
   * @returns Campo de WhatsApp da conta, que pode ser nulo.
   */
  async contactProfile(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { whatsappNumber: true },
    });
  }

  /**
   * Atualiza o contato da própria sessão sem modificar autenticação ou anúncios.
   *
   * @param userId - Identificador do titular da conta.
   * @param whatsappNumber - Número internacional já validado pela camada HTTP.
   * @returns Campo de WhatsApp salvo na conta.
   */
  updateContact(userId: string, whatsappNumber: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { whatsappNumber },
      select: { whatsappNumber: true },
    });
  }

  /**
   * Libera o WhatsApp do anunciante apenas ao interessado após aceite explícito.
   *
   * @param userId - Identificador do participante que solicita o contato.
   * @param id - Identificador da negociação.
   * @returns Link `wa.me` do anunciante, sem expor o número em outras consultas.
   * @throws {NotFoundException} Quando a negociação ou o contato não existe.
   * @throws {ForbiddenException} Quando o solicitante não é o interessado ou falta aceite do anunciante.
   */
  async contactForParticipant(userId: string, id: string) {
    const negotiation = await this.prisma.negotiation.findFirst({
      where: { id, participants: { some: { userId } } },
      select: {
        status: true,
        listing: { select: { ownerId: true } },
        auditEvents: {
          where: { action: { in: ['SALE_ACCEPTED', 'TRADE_ACCEPTED'] } },
          select: { actorId: true },
        },
      },
    });
    if (!negotiation) throw new NotFoundException('Negociação não encontrada.');
    if (
      negotiation.listing.ownerId === userId ||
      negotiation.status !== NegotiationStatus.APPROVED ||
      !negotiation.auditEvents.some(
        (event) => event.actorId === negotiation.listing.ownerId,
      )
    )
      throw new ForbiddenException(
        'Contato disponível somente ao interessado após o aceite do anunciante.',
      );
    const owner = await this.contactProfile(negotiation.listing.ownerId);
    if (!owner.whatsappNumber)
      throw new NotFoundException(
        'O anunciante ainda não cadastrou seu WhatsApp.',
      );
    return { url: `https://wa.me/${owner.whatsappNumber}` };
  }
  /**
   * Busca um anúncio disponível e, se informado, compatível com a modalidade.
   *
   * @param id - Identificador do anúncio.
   * @param mode - Modalidade exigida, quando a operação requer uma específica.
   * @returns Registro do anúncio disponível.
   * @throws {NotFoundException} Se o anúncio não existir, estiver indisponível ou não corresponder à modalidade.
   */
  private async availableListing(id: string, mode?: ListingMode) {
    const listing = await this.prisma.listing.findUnique({ where: { id } });
    if (
      !listing ||
      listing.status !== ListingStatus.AVAILABLE ||
      (mode && listing.mode !== mode)
    )
      throw new NotFoundException('Anúncio disponível não encontrado.');
    return listing;
  }
}
