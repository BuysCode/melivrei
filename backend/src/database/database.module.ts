import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/** Compartilha a conexão Prisma com os módulos da aplicação. */
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class DatabaseModule {}
