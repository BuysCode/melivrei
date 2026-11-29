import { Module } from '@nestjs/common';
import { BetterAuthGuard } from './better-auth.guard.js';

/** Disponibiliza o guarda de sessão para os módulos que protegem rotas. */
@Module({
  providers: [BetterAuthGuard],
  exports: [BetterAuthGuard],
})
export class AuthModule {}
