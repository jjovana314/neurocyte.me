import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtUser } from 'src/auth/classes/jwt-user.class';
import { RolesGuard } from '../decorators/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { RoleEnum } from 'src/auth/enums/role.enum';
import { PatientPdfExportService } from './patient-pdf-export.service';

@Controller('pdf')
@UseGuards(AuthGuard('jwt'), RolesGuard)
// Admins manage accounts and have no access to patient data.
@Roles(RoleEnum.DOCTOR, RoleEnum.SUPPORT_ENGINEER)
@ApiTags('pdf')
@ApiBearerAuth('bearer')
export class PdfExportController {
  constructor(
    private readonly patientPdfExportService: PatientPdfExportService,
  ) {}

  @Get(':patientId/export')
  async exportPatientPdf(
    @CurrentUser() user: JwtUser,
    @Param('patientId', ParseIntPipe) patientId: number,
  ): Promise<StreamableFile> {
    const buffer = await this.patientPdfExportService.exportPatientPdf(
      user.id,
      patientId,
      user.role.name,
    );
    // Headers are set on the file itself (not via @Header) so that error
    // responses keep their JSON Content-Type.
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: 'attachment; filename="patient-report.pdf"',
    });
  }
}
