import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { InstrumentsService } from './instruments.service.js';

@Controller('instruments')
@UseGuards(AuthGuard)
export class InstrumentsController {
  constructor(private readonly instruments: InstrumentsService) {}

  @Get()
  findAll() {
    return this.instruments.findAll();
  }
}
