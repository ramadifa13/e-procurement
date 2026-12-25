import { Module } from '@nestjs/common';
import { RecordsController } from './records.controller';
import { RecordsService } from './records.service';
import { WorkflowController } from './workflow.controller';
import { OperationsController } from './operations.controller';
import { IdentityController } from './identity.controller';
import { AdminController } from './admin.controller';
import { DocumentsController } from './documents.controller';
import { FulfillmentController } from './fulfillment.controller';
import { ContractsController } from './contracts.controller';
import { JobsController } from './jobs.controller';
import { PerformanceController } from './performance.controller';
import { ReportsController } from './reports.controller';
import { DashboardController } from './dashboard.controller';
import { HealthController } from './health.controller';
import { PlanningController } from './planning.controller';

@Module({
  controllers: [
    RecordsController,
    WorkflowController,
    OperationsController,
    IdentityController,
    AdminController,
    DocumentsController,
    FulfillmentController,
    ContractsController,
    JobsController,
    PerformanceController,
    ReportsController,
    DashboardController,
    HealthController,
    PlanningController,
  ],
  providers: [RecordsService],
})
export class AppModule {}
