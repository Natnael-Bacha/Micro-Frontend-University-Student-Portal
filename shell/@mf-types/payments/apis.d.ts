
    export type RemoteKeys = 'payments/App';
    type PackageType<T> = T extends 'payments/App' ? typeof import('payments/App') :any;