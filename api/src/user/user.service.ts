import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { PinoLogger } from 'nestjs-pino';
import { User } from './entities/user.entity';
import { Raw, Repository } from 'typeorm';
import { config } from '../config/config';
import { MailService } from './mail.service';
import { RoleEnum } from 'src/auth/enums/role.enum';
import { UserSummaryDto } from './dtos/user-summary.dto';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User) private userRepository: Repository<User>,
    private readonly mailService: MailService,
    private readonly logger: PinoLogger,
  ) {}

  async findUserByEmail(email: string): Promise<User | null> {
    return await this.userRepository.findOne({
      where: { email: this.emailMatches(email) },
    });
  }

  async findUserById(id: number): Promise<User | null> {
    return await this.userRepository.findOne({
      where: { id },
      relations: ['role'],
    });
  }

  async validateUser(email: string, password: string): Promise<User | null> {
    const user = await this.userRepository.findOne({
      where: { email: this.emailMatches(email) },
      relations: ['role'],
    });

    if (!user) {
      this.logger.error(`User not found with email: ${email}`);
      return null;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    this.logger.info(`Password validation result for ${email}: ${isMatch}`);

    if (isMatch) {
      this.logger.info(`User ${email} authenticated successfully`);
      return user;
    }

    this.logger.error(`Invalid password for user: ${email}`);
    return null;
  }

  async save(user: User): Promise<User> {
    const newUser = this.userRepository.create(user);
    return await this.userRepository.save(newUser);
  }

  // Returns only the fields the admin screen needs, never password hashes or
  // reset/deactivation tokens.
  async findAll(): Promise<UserSummaryDto[]> {
    const users = await this.userRepository.find({
      relations: ['role'],
      order: { id: 'ASC' },
    });
    return users.map(({ id, email, firstName, lastName, role }) => ({
      id,
      email,
      name: `${firstName} ${lastName}`,
      role: role?.name ?? null,
    }));
  }

  async remove(id: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    try {
      return await this.userRepository.remove(user);
    } catch (error) {
      // patient.doctorId references the user; patient records are never
      // removed along with an account.
      if (error?.code === 'ER_ROW_IS_REFERENCED_2') {
        throw new ConflictException(
          'This user still has patients and cannot be deleted',
        );
      }
      throw error;
    }
  }

  async requestDeactivation(userId: number): Promise<void> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['role'],
    });
    if (!user) {
      throw new NotFoundException(`User with id ${userId} not found`);
    }

    const token = randomUUID();
    user.deactivationToken = token;
    await this.userRepository.save(user);

    const admins = await this.userRepository.find({
      where: { role: { name: RoleEnum.ADMIN } },
      relations: ['role'],
    });
    const deactivationLink = `${config.get().APP_URL}/user/deactivate/${token}`;
    const userName = `${user.firstName} ${user.lastName}`;

    for (const admin of admins) {
      await this.mailService.sendDeactivationEmail(
        admin.email,
        deactivationLink,
        userName,
      );
    }
  }

  async removeByToken(token: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { deactivationToken: token },
    });
    if (!user) {
      throw new NotFoundException('Invalid or expired deactivation token');
    }
    return this.userRepository.remove(user);
  }

  async sendPasswordReset(email: string): Promise<void> {
    const user = await this.userRepository.findOne({
      where: { email: this.emailMatches(email) },
    });
    // Always return silently to avoid revealing whether the email exists
    if (!user) return;

    await this.issuePasswordReset(user);
  }

  async sendPasswordResetById(id: number): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    await this.issuePasswordReset(user);
  }

  private async issuePasswordReset(user: User): Promise<void> {
    const token = randomUUID();
    user.resetPasswordToken = token;
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await this.userRepository.save(user);

    const resetLink = `${config.get().FRONTEND_URL}/reset-password?token=${token}`;
    await this.mailService.sendPasswordResetEmail(
      user.email,
      resetLink,
      `${user.firstName} ${user.lastName}`,
    );
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const user = await this.userRepository.findOne({
      where: { resetPasswordToken: token },
    });
    if (
      !user ||
      !user.resetPasswordExpires ||
      user.resetPasswordExpires < new Date()
    ) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const salt = await bcrypt.genSalt();
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await this.userRepository.save(user);
  }

  // Emails are compared trimmed and case-insensitively, so "Jane@x.com " and
  // "jane@x.com" are treated as the same account. The column side is
  // normalised too, to match rows stored before emails were normalised on
  // registration.
  private emailMatches(email: string) {
    return Raw((alias) => `LOWER(TRIM(${alias})) = :email`, {
      email: normalizeEmail(email),
    });
  }
}

export function normalizeEmail(email: string): string {
  return (email ?? '').trim().toLowerCase();
}
