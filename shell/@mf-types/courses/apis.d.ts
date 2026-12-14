
    export type RemoteKeys = 'courses/App';
    type PackageType<T> = T extends 'courses/App' ? typeof import('courses/App') :any;