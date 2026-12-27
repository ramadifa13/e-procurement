import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RecordStatus } from '@eproc/database';
import { AuthGuard, AuthRequest } from './auth.guard';
import { can, ModuleName, modules } from './permissions';
import { RecordsService } from './records.service';

@ApiTags('records')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('records')
export class RecordsController {
  constructor(private readonly records: RecordsService) {}

  private check(request: AuthRequest, module: string, action: 'read' | 'write'): ModuleName {
    if (!(module in modules)) throw new BadRequestException('Unknown module');
    const name = module as ModuleName;
    if (!can(request.profile.role, name, action)) throw new ForbiddenException();
    return name;
  }

  @Get(':module')
  list(@Req() request: AuthRequest, @Param('module') module: string, @Query() query: { search?: string; status?: RecordStatus; page?: string; pageSize?: string; sort?: string }) {
    return this.records.list(request.profile, this.check(request, module, 'read'), query);
  }

  @Get(':module/:id')
  get(@Req() request: AuthRequest, @Param('module') module: string, @Param('id') id: string) {
    return this.records.get(request.profile, this.check(request, module, 'read'), id);
  }

  @Get(':module/:id/history')
  history(@Req() request: AuthRequest, @Param('module') module: string, @Param('id') id: string, @Query('page') page?: string) {
    return this.records.history(request.profile, this.check(request, module, 'read'), id, page);
  }

  @Post(':module')
  create(@Req() request: AuthRequest, @Param('module') module: string, @Body() body: unknown) {
    return this.records.create(request.profile, this.check(request, module, 'write'), body);
  }

  @Patch(':module/:id')
  update(@Req() request: AuthRequest, @Param('module') module: string, @Param('id') id: string, @Body() body: unknown) {
    return this.records.update(request.profile, this.check(request, module, 'write'), id, body);
  }
}
