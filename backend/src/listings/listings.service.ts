import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ListingStatus, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';
import { CreateListingDto } from './dto/create-listing.dto.js';
import { ListListingsDto } from './dto/list-listings.dto.js';

const listingInclude = {
  book: true,
  images: true,
  owner: { select: { id: true, name: true } },
} satisfies Prisma.ListingInclude;

/** Implementa as regras de negócio de publicação e consulta de anúncios. */
@Injectable()
export class ListingsService {
  /** @param prisma - Cliente de banco de dados injetado pelo NestJS. */
  constructor(private readonly prisma: PrismaService) {}
  /**
   * Publica um anúncio pertencente ao usuário informado.
   *
   * @param ownerId - Identificador do proprietário autenticado.
   * @param dto - Dados validados do livro e do anúncio.
   * @returns Anúncio recém-criado com livro, imagens e proprietário.
   * @throws {BadRequestException} Quando uma venda não informa preço.
   */
  async create(ownerId: string, dto: CreateListingDto) {
    if (dto.mode === 'SALE' && dto.price === undefined)
      throw new BadRequestException(
        'Preço é obrigatório para anúncios de venda.',
      );
    return this.prisma.listing.create({
      data: {
        owner: { connect: { id: ownerId } },
        description: dto.description,
        condition: dto.condition,
        mode: dto.mode,
        price: dto.price,
        book: {
          create: {
            title: dto.title,
            author: dto.author,
            isbn: dto.isbn,
            genre: dto.genre,
          },
        },
        images: {
          create: dto.images?.map((image) => ({
            url: image.url,
            altText: image.altText,
          })),
        },
      },
      include: listingInclude,
    });
  }
  /**
   * Retorna anúncios disponíveis, opcionalmente filtrados por texto e modalidade.
   *
   * @param query - Filtros de texto e modalidade recebidos pela rota pública.
   * @returns Anúncios disponíveis ordenados da publicação mais recente.
   */
  findAvailable(query: ListListingsDto) {
    const search = query.search?.trim();
    return this.prisma.listing.findMany({
      where: {
        status: ListingStatus.AVAILABLE,
        mode: query.mode,
        ...(search
          ? {
              OR: [
                { book: { title: { contains: search, mode: 'insensitive' } } },
                { book: { author: { contains: search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: listingInclude,
      orderBy: { createdAt: 'desc' },
    });
  }
  /**
   * Retorna todos os anúncios do proprietário, inclusive os indisponíveis.
   *
   * @param ownerId - Identificador do proprietário.
   * @returns Anúncios do usuário ordenados da publicação mais recente.
   */
  findMine(ownerId: string) {
    return this.prisma.listing.findMany({
      where: { ownerId },
      include: listingInclude,
      orderBy: { createdAt: 'desc' },
    });
  }
  /**
   * Consulta um anúncio pelo identificador.
   *
   * @param id - Identificador do anúncio.
   * @returns Anúncio com seus dados relacionados para exibição.
   * @throws {NotFoundException} Quando o anúncio não existe.
   */
  async findOne(id: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: listingInclude,
    });
    if (!listing) throw new NotFoundException('Anúncio não encontrado.');
    return listing;
  }
  /**
   * Cancela um anúncio do seu proprietário, desde que não exista negociação ativa.
   *
   * @param id - Identificador do anúncio.
   * @param ownerId - Identificador do usuário que solicita o cancelamento.
   * @returns Anúncio atualizado com estado cancelado.
   * @throws {ForbiddenException} Quando o usuário não é o proprietário.
   * @throws {BadRequestException} Quando o anúncio está reservado ou em negociação.
   */
  async remove(id: string, ownerId: string) {
    const listing = await this.findOne(id);
    if (listing.ownerId !== ownerId)
      throw new ForbiddenException('Você não pode remover este anúncio.');
    if (
      listing.status === ListingStatus.IN_NEGOTIATION ||
      listing.status === ListingStatus.RESERVED
    )
      throw new BadRequestException(
        'Anúncios com negociação ativa não podem ser removidos.',
      );
    return this.prisma.listing.update({
      where: { id },
      data: { status: ListingStatus.CANCELLED },
    });
  }
}
