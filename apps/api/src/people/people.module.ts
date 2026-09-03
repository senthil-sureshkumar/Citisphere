import { Module } from '@nestjs/common';
import { InvitationsController, PeopleController } from './people.controller';
import { PeopleService } from './people.service';
@Module({ controllers: [PeopleController, InvitationsController], providers: [PeopleService] })
export class PeopleModule {}
