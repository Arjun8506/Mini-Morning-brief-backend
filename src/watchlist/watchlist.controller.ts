import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { WatchlistService } from './watchlist.service.js';

@Controller('watchlist')
@UseGuards(AuthGuard)
export class WatchlistController {
  constructor(private readonly watchlist: WatchlistService) {}

  @Get()
  findAll(@Req() req: { userId: string }) {
    return this.watchlist.findAll(req.userId);
  }

  @Post()
  add(@Req() req: { userId: string }, @Body() body: unknown) {
    return this.watchlist.add(req.userId, body);
  }

  @Delete(':symbol')
  remove(@Req() req: { userId: string }, @Param('symbol') symbol: string) {
    return this.watchlist.remove(req.userId, symbol);
  }
}
