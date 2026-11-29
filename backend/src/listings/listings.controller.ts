import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/current-user.decorator.js';
import { BetterAuthGuard } from '../auth/better-auth.guard.js';
import { CreateListingDto } from './dto/create-listing.dto.js';
import { ListListingsDto } from './dto/list-listings.dto.js';
import { ListingsService } from './listings.service.js';

/** Expõe as rotas HTTP do catálogo e da gestão de anúncios. */
@ApiTags('Anúncios')
@Controller('listings')
export class ListingsController {
  /** @param listings - Serviço que executa consultas e operações de anúncios. */
  constructor(private readonly listings: ListingsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar anúncios disponíveis' })
  @ApiOkResponse({ description: 'Catálogo público.' })
  /**
   * Lista o catálogo público com filtros opcionais.
   *
   * @param query - Texto e modalidade usados para filtrar os anúncios.
   * @returns Anúncios disponíveis em ordem decrescente de publicação.
   */
  findAll(@Query() query: ListListingsDto) {
    return this.listings.findAvailable(query);
  }
  @Get('mine')
  @UseGuards(BetterAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Listar anúncios do usuário autenticado' })
  /**
   * Lista os anúncios pertencentes ao usuário autenticado.
   *
   * @param user - Identidade validada pelo guarda da rota.
   * @returns Anúncios publicados pelo usuário.
   */
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.listings.findMine(user.id);
  }
  @Get(':id')
  @ApiOperation({ summary: 'Consultar anúncio' })
  /**
   * Busca um anúncio pelo identificador.
   *
   * @param id - Identificador do anúncio.
   * @returns Dados do anúncio, do livro, das imagens e do proprietário.
   */
  findOne(@Param('id') id: string) {
    return this.listings.findOne(id);
  }
  @Post()
  @UseGuards(BetterAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Publicar anúncio' })
  @ApiCreatedResponse({ description: 'Anúncio publicado.' })
  /**
   * Cria o livro e o anúncio associados à sessão atual.
   *
   * @param user - Identidade do proprietário obtida da sessão.
   * @param dto - Dados validados do livro, modalidade, preço e imagens.
   * @returns Anúncio criado com dados do livro, imagens e proprietário.
   */
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateListingDto,
  ) {
    return this.listings.create(user.id, dto);
  }
  @Delete(':id')
  @UseGuards(BetterAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Cancelar anúncio próprio' })
  /**
   * Marca como cancelado um anúncio pertencente ao usuário atual.
   *
   * @param id - Identificador do anúncio.
   * @param user - Identidade do proprietário autenticado.
   * @returns Registro atualizado do anúncio.
   * @throws {ForbiddenException} Se o anúncio pertencer a outra pessoa.
   * @throws {BadRequestException} Se houver negociação ativa.
   */
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.listings.remove(id, user.id);
  }
}
