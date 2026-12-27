import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import jwt from 'jsonwebtoken';

// Add @UseGuards(AuthGuard) to a controller to require login.
// After this runs, request.userId holds the logged-in user's id.
@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const token = (request.headers.authorization ?? '').replace('Bearer ', '');
    try {
      request.userId = (jwt.verify(token, process.env.JWT_SECRET!) as { sub: string }).sub;
      return true;
    } catch {
      throw new UnauthorizedException('Please log in again');
    }
  }
}
