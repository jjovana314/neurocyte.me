import {
  Controller,
  Delete,
  Get,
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

@Controller('user')
@ApiTags('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Delete(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleEnum.ADMIN)
  @ApiBearerAuth('bearer')
  async remove(@Param('id', ParseIntPipe) id: number): Promise<User> {
    return this.userService.remove(id);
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
