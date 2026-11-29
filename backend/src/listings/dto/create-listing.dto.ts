import { BookCondition, ListingMode } from '../../generated/prisma/client.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

/** Representa uma imagem vinculada ao anúncio durante sua criação. */
class ListingImageDto {
  /** URL absoluta da imagem. */
  @ApiProperty() @IsUrl() url!: string;
  /** Texto alternativo opcional para acessibilidade. */
  @ApiPropertyOptional() @IsOptional() @IsString() altText?: string;
}
/** Dados validados para publicar um livro para venda ou troca. */
export class CreateListingDto {
  /** Título do livro, limitado a 200 caracteres. */
  @ApiProperty() @IsString() @MaxLength(200) title!: string;
  /** Nome do autor, limitado a 160 caracteres. */
  @ApiProperty() @IsString() @MaxLength(160) author!: string;
  /** ISBN opcional informado como texto. */
  @ApiPropertyOptional() @IsOptional() @IsString() isbn?: string;
  /** Gênero ou categoria informada para o livro. */
  @ApiPropertyOptional() @IsOptional() @IsString() genre?: string;
  /** Descrição do estado e das características do exemplar. */
  @ApiProperty() @IsString() @MaxLength(2000) description!: string;
  /** Estado de conservação do livro. */
  @ApiProperty({ enum: BookCondition })
  @IsEnum(BookCondition)
  condition!: BookCondition;
  /** Define se o anúncio aceita venda ou troca. */
  @ApiProperty({ enum: ListingMode }) @IsEnum(ListingMode) mode!: ListingMode;
  /** Preço não negativo; obrigatório quando `mode` é `SALE`. */
  @ApiPropertyOptional({ minimum: 0, description: 'Obrigatório para venda.' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;
  /** Imagens opcionais associadas ao anúncio. */
  @ApiPropertyOptional({ type: [ListingImageDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ListingImageDto)
  images?: ListingImageDto[];
}
