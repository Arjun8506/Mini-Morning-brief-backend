import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { BriefService } from './brief.service.js';

@Controller('brief')
@UseGuards(AuthGuard)
export class BriefController {
  constructor(private readonly brief: BriefService) {}

  @Get()
  getBrief(@Req() req: { userId: string }, @Query('date') date?: string) {
    return this.brief.getBrief(req.userId, date);
  }
}
