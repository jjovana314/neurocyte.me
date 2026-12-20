import {
  Controller,
  BadRequestException,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { User } from 'src/user/entities/user.entity';
import { Roles } from 'src/patients/decorators/roles.decorator';
import { RolesGuard } from 'src/patients/decorators/roles.guard';
import { UserService } from './user.service';
import { RoleEnum } from 'src/auth/enums/role.enum';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtUser } from 'src/auth/classes/jwt-user.class';
import { UserSummaryDto } from './dtos/user-summary.dto';

@Controller('user')
@ApiTags('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleEnum.ADMIN)
  @ApiBearerAuth('bearer')
  async findAll(): Promise<UserSummaryDto[]> {
    return this.userService.findAll();
  }

  @Delete(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleEnum.ADMIN)
  @ApiBearerAuth('bearer')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: JwtUser,
  ): Promise<void> {
    if (id === currentUser.id) {
      throw new BadRequestException('You cannot delete your own account');
    }
    await this.userService.remove(id);
  }

  @Post(':id/password-reset')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleEnum.ADMIN)
  @ApiBearerAuth('bearer')
  @HttpCode(HttpStatus.NO_CONTENT)
  async sendPasswordReset(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    return this.userService.sendPasswordResetById(id);
  }

  @Post(':id/request-deactivation')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth('bearer')
  async requestDeactivation(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    return this.userService.requestDeactivation(id);
  }

  @Get('deactivate/:token')
  async deactivateByToken(@Param('token') token: string): Promise<User> {
    return this.userService.removeByToken(token);
  }
}
