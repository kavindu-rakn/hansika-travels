import {
  memoryEnquiryRepository,
  memoryRateLimiter,
} from '../../src/infrastructure/memory/memory-adapters';
import { enquiryRepositoryContract } from './enquiry-repository.contract';
import { rateLimiterContract } from './rate-limiter.contract';

// The in-memory fakes, in Node with the unit tests.
enquiryRepositoryContract('in memory', () => Promise.resolve(memoryEnquiryRepository()));
rateLimiterContract('in memory', () => Promise.resolve(memoryRateLimiter()));
