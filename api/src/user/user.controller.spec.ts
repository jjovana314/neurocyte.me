import { Test, TestingModule } from '@nestjs/testing';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { BadRequestException } from '@nestjs/common';
import { JwtUser } from 'src/auth/classes/jwt-user.class';
import { RolesGuard } from 'src/patients/decorators/roles.guard';

describe('UserController', () => {
  let controller: UserController;

  const mockUserService = {
    remove: jest.fn(),
    findAll: jest.fn(),
    sendPasswordResetById: jest.fn(),
    requestDeactivation: jest.fn(),
    removeByToken: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserController],
      providers: [{ provide: UserService, useValue: mockUserService }],
    })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<UserController>(UserController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  const admin = { id: 1 } as JwtUser;

  it('delegates DELETE :id to userService.remove without returning the user', async () => {
    mockUserService.remove.mockResolvedValue({ id: 5 });

    await expect(controller.remove(5, admin)).resolves.toBeUndefined();
    expect(mockUserService.remove).toHaveBeenCalledWith(5);
  });

  it('refuses to let an admin delete their own account', async () => {
    await expect(controller.remove(1, admin)).rejects.toThrow(
      BadRequestException,
    );
    expect(mockUserService.remove).not.toHaveBeenCalled();
  });

  it('delegates GET to userService.findAll', async () => {
    mockUserService.findAll.mockResolvedValue([]);

    await expect(controller.findAll()).resolves.toEqual([]);
  });

  it('delegates POST :id/password-reset to userService', async () => {
    await controller.sendPasswordReset(9);

    expect(mockUserService.sendPasswordResetById).toHaveBeenCalledWith(9);
  });

  it('delegates POST :id/request-deactivation to userService.requestDeactivation', async () => {
    mockUserService.requestDeactivation.mockResolvedValue(undefined);

    await controller.requestDeactivation(8);

    expect(mockUserService.requestDeactivation).toHaveBeenCalledWith(8);
  });

  it('delegates GET deactivate/:token to userService.removeByToken', async () => {
    const user = { id: 2 };
    mockUserService.removeByToken.mockResolvedValue(user);

    await expect(controller.deactivateByToken('tok-123')).resolves.toBe(user);
    expect(mockUserService.removeByToken).toHaveBeenCalledWith('tok-123');
  });
});
