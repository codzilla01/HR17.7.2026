import { Module } from '@nestjs/common';
import { BranchesController } from './branches.controller';
import { AuthModule } from '../auth/auth.module';
@Module({ imports: [AuthModule], controllers: [BranchesController] })
export class BranchesModule {}