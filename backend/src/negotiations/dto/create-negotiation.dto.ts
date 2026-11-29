import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
/** Dados necessários para iniciar a compra de um anúncio de venda. */
export class CreatePurchaseDto {
  /** Identificador UUID do anúncio de venda que será objeto da proposta. */
  @ApiProperty() @IsUUID() listingId!: string;
}
/** Dados necessários para propor a troca entre dois anúncios. */
export class CreateTradeDto {
  /** Identificador UUID do anúncio de outro usuário que se deseja receber. */
  @ApiProperty() @IsUUID() listingId!: string;
  /** Identificador UUID do anúncio próprio oferecido em troca. */
  @ApiProperty() @IsUUID() offeredListingId!: string;
  /** Mensagem opcional ao anunciante, limitada a 500 caracteres. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}
