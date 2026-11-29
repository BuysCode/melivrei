import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/current-user.decorator.js';
import { BetterAuthGuard } from '../auth/better-auth.guard.js';
import {
  CreatePurchaseDto,
  CreateTradeDto,
} from './dto/create-negotiation.dto.js';
import { NegotiationsService } from './negotiations.service.js';
import { UpdateContactDto } from './dto/update-contact.dto.js';
/** Expõe os fluxos autenticados de negociação e contato entre participantes. */
@ApiTags('Negociações')
@ApiCookieAuth()
@UseGuards(BetterAuthGuard)
@Controller('negotiations')
export class NegotiationsController {
  /** @param negotiations - Serviço que aplica as regras de negociação. */
  constructor(private readonly negotiations: NegotiationsService) {}

  @Get('contact-profile')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar o próprio WhatsApp' })
  /**
   * Consulta o WhatsApp cadastrado pelo próprio usuário.
   *
   * @param user - Usuário autenticado cuja informação será consultada.
   * @returns O número cadastrado ou `null` quando ainda não foi informado.
   */
  contactProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.negotiations.contactProfile(user.id);
  }

  @Patch('contact-profile')
  @ApiOperation({ summary: 'Cadastrar ou atualizar o próprio WhatsApp' })
  /**
   * @param user - Usuário autenticado que é dono do contato.
   * @param dto - Número internacional validado, composto apenas por dígitos.
   * @returns O contato atualizado da própria conta.
   */
  updateContact(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateContactDto,
  ) {
    return this.negotiations.updateContact(user.id, dto.whatsappNumber);
  }

  @Get(':id/contact')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Obter WhatsApp do anunciante após aceite da proposta',
  })
  /**
   * @param user - Usuário autenticado que solicita o contato.
   * @param id - Identificador da negociação.
   * @returns URL `wa.me` do anunciante para o interessado após o aceite.
   * @throws {NotFoundException} Se a negociação ou o contato não estiver disponível.
   * @throws {ForbiddenException} Se o solicitante não puder acessar o contato.
   */
  contact(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.negotiations.contactForParticipant(user.id, id);
  }
  @Post('purchases')
  @ApiOperation({ summary: 'Enviar proposta de compra' })
  /**
   * Inicia uma negociação de venda para o comprador autenticado.
   *
   * @param user - Usuário autenticado que envia a proposta.
   * @param dto - Identificador do anúncio de venda.
   * @returns Negociação criada com estado pendente.
   */
  purchase(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePurchaseDto,
  ) {
    return this.negotiations.purchase(user.id, dto);
  }
  @Post('trades')
  @ApiOperation({ summary: 'Propor troca' })
  /**
   * Cria uma proposta de troca entre anúncios.
   *
   * @param user - Usuário autenticado que oferece seu anúncio.
   * @param dto - Anúncio solicitado, anúncio oferecido e mensagem opcional.
   * @returns Negociação criada com os dados da oferta de troca.
   */
  trade(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateTradeDto) {
    return this.negotiations.trade(user.id, dto);
  }
  @Get('purchases')
  @ApiOperation({ summary: 'Listar compras e vendas do participante' })
  /**
   * Lista as negociações associadas à sessão atual.
   *
   * @param user - Participante autenticado.
   * @returns Resumo das negociações em ordem decrescente de criação.
   */
  listPurchases(@CurrentUser() user: AuthenticatedUser) {
    return this.negotiations.listPurchases(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar negociação e histórico' })
  /**
   * Consulta uma negociação visível ao usuário autenticado.
   *
   * @param user - Participante autenticado.
   * @param id - Identificador da negociação.
   * @returns Dados da negociação, histórico e indicador de disponibilidade de contato.
   * @throws {NotFoundException} Se a negociação não existir ou não pertencer ao usuário.
   */
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.negotiations.findOneForParticipant(user.id, id);
  }
  @Patch(':id/accept')
  @ApiOperation({ summary: 'Aceitar proposta de venda ou troca' })
  /**
   * Aceita a proposta como proprietário do anúncio solicitado.
   *
   * @param user - Proprietário autenticado do anúncio.
   * @param id - Identificador da negociação.
   * @returns Negociação com a decisão aplicada.
   * @throws {BadRequestException} Se a proposta não estiver pendente ou faltar WhatsApp.
   * @throws {ConflictException} Se outra decisão concorrente já foi registrada.
   */
  accept(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.negotiations.decide(user.id, id, true);
  }
  @Patch(':id/reject')
  @ApiOperation({ summary: 'Recusar proposta de venda ou troca' })
  /**
   * Recusa a proposta como proprietário do anúncio solicitado.
   *
   * @param user - Proprietário autenticado do anúncio.
   * @param id - Identificador da negociação.
   * @returns Negociação com a decisão aplicada.
   * @throws {BadRequestException} Se a proposta não estiver pendente.
   * @throws {ConflictException} Se outra decisão concorrente já foi registrada.
   */
  reject(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.negotiations.decide(user.id, id, false);
  }
}
