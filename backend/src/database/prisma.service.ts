import {
  INestApplication,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/client.js';
import { createPrismaAdapter } from './prisma-adapter.js';

/** Gerencia o ciclo de vida da conexão Prisma dentro do NestJS. */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  /** Cria o cliente Prisma com o adaptador PostgreSQL da aplicação. */
  constructor() {
    super({ adapter: createPrismaAdapter() });
  }

  /** Abre a conexão com o banco quando o módulo é inicializado. */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }
  /** Fecha a conexão com o banco durante a finalização do módulo. */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
  /**
   * Registra o encerramento ordenado da aplicação antes da saída do processo.
   *
   * @param app - Aplicação NestJS que deve ser encerrada.
   */
  async enableShutdownHooks(app: INestApplication): Promise<void> {
    process.once('beforeExit', () => void app.close());
  }
}
