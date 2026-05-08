// Instantiate all workers on import — each worker self-registers with its BullMQ queue
export { ProfileWorker,      profileWorker }      from '@/agents/ProfileWorker';
export { EligibilityWorker,  eligibilityWorker }  from '@/agents/EligibilityWorker';
export { StatusWorker,       statusWorker }       from '@/agents/StatusWorker';
export { NotificationWorker, notificationWorker } from '@/agents/NotificationWorker';
export { GrievanceWorker,    grievanceWorker }    from '@/agents/GrievanceWorker';
