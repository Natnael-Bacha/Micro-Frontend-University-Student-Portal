import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { Role } from './auth';

export type RemoteComponent = LazyExoticComponent<
  ComponentType<{ token: string }>
>;

export type RemoteRoute = {
  path: string;
  label: string;
  roles: readonly Role[];
  component: RemoteComponent;
};

export const remoteRoutes: RemoteRoute[] = [
  {
    path: 'courses',
    label: 'Courses',
    roles: ['student', 'instructor', 'admin'],
    component: lazy(() => import('courses/App')),
  },
  {
    path: 'grades',
    label: 'Grades',
    roles: ['student', 'instructor', 'admin'],
    component: lazy(() => import('grades/App')),
  },
  {
    path: 'payments',
    label: 'Payments',
    roles: ['student'],
    component: lazy(() => import('payments/App')),
  },
];
