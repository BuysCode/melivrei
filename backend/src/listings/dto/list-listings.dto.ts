import { ListingMode } from '../../generated/prisma/client.js';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';

/** Filtros opcionais aplicados à consulta pública de anúncios. */
export class ListListingsDto {
  /** Busca textual aplicada ao título e ao autor, sem diferenciar maiúsculas. */
  @ApiPropertyOptional() @IsOptional() @IsString() search?: string;
  /** Limita os resultados a anúncios de venda ou de troca. */
  @ApiPropertyOptional({ enum: ListingMode })
  @IsOptional()
  @IsEnum(ListingMode)
  mode?: ListingMode;
}
