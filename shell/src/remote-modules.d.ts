declare module 'courses/App' {
  import type { ComponentType } from 'react';

  const App: ComponentType<{ token: string }>;
  export default App;
}

declare module 'grades/App' {
  import type { ComponentType } from 'react';

  const App: ComponentType<{ token: string }>;
  export default App;
}

declare module 'payments/App' {
  import type { ComponentType } from 'react';

  const App: ComponentType<{ token: string }>;
  export default App;
}
