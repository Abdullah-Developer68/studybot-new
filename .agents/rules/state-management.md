These are the general rules of state management and best practices of zustand that you have to follow to pass the data among two or more components. If you think that a usecase is better off being implemented some other way, then ask for user acceptance. If the user does not respond in under 1 minute, proceed with the implementation and tell the user at the end.

# Rules:

1.  Use Zustand as the state mangement library
2.  Passing props leads to prop drilling ,so it's not allowed. You need to share the data from the respective store of the components.
    - Exception: props are fine when a library passes them to our component (like Streamdown giving a code block its `children`), and when using shadcn UI components (like `value` on a copy button).

---

# Zustand Best Practices:

Follow these practices when implementing state management using zustand, examples are given with them as well.

### 1. Only Export Custom Hooks

Exporting the raw store (`useBearStore`) lets any component subscribe to the entire store by mistake (`useBearStore()`), causing unnecessary re-renders whenever *any* field changes. Keeping the store private and exporting custom selector hooks encapsulates how state is accessed.

#### Avoid

Exporting the raw store directly:

```ts
// X Avoid: Exporting the raw store directly
export const useBearStore = create<BearState>((set) => ({
  bears: 0,
  fish: 0,
  increaseBears: () => set((s) => ({ bears: s.bears + 1 })),
}));

// Any component can accidentally subscribe to everything:
// const { bears } = useBearStore(); // Re-renders even when `fish` changes!
```

#### Prefer
  ```ts
  // Prefer: Keep the store unexported and expose custom hooks
  const useBearStore = create<BearState>((set) => ({
    bears: 0,
    fish: 0,
    actions: {
      increaseBears: () => set((s) => ({ bears: s.bears + 1 })),
    },
  }));
  
  export const useBears = () => useBearStore((state) => state.bears);
  export const useFish = () => useBearStore((state) => state.fish);
  export const useBearActions = () => useBearStore((state) => state.actions);
  ```
  ---
### 2. Use Atomic, Stable Selectors

Zustand uses strict equality (`Object.is`) to decide whether to re-render a component. Returning a new object or array from a selector (like `state => ({ bears: state.bears, fish: state.fish })`) creates a new reference on every state change, triggering extra re-renders.

#### Avoid

  ```ts
  // Avoid: Returning a fresh object from a selector
  const { bears, fish } = useBearStore((state) => ({
    bears: state.bears,
    fish: state.fish,
  })); // New object every time -> unnecessary re-renders
  ```
#### Prefer

```ts
// Prefer: Atomic selectors (one primitive/value per hook)
const bears = useBears(); // state => state.bears
const fish = useFish();   // state => state.fish

// Or, if you truly need multiple values in one selector, use `useShallow`:
import { useShallow } from 'zustand/react/shallow';

const { bears, fish } = useBearStore(
  useShallow((state) => ({ bears: state.bears, fish: state.fish }))
);
```
---

### 3. Use `useStore` for Derived State

Actions are static functions—they never change after the store is created. Grouping them under a dedicated `actions` namespace lets components grab all actions in a single hook (`useBearActions()`) without ever re-rendering when state updates.

#### Prefer

```ts
type BearStore = {
  bears: number;
  fish: number;
  actions: {
    addBear: (by: number) => void;
    eatFish: () => void;
    reset: () => void;
  };
};

// Actions live in their own static object
const useBearStore = create<BearStore>((set) => ({
  bears: 0,
  fish: 10,
  actions: {
    addBear: (by) => set((state) => ({ bears: state.bears + by })),
    eatFish: () => set((state) => ({ fish: Math.max(0, state.fish - 1) })),
    reset: () => set({ bears: 0, fish: 10 }),
  },
}));

// Static reference: components using only actions won't re-render on state changes
export const useBearActions = () => useBearStore((state) => state.actions);
``` 

```tsx
function Controls() {
  const { addBear, eatFish } = useBearActions();
  return (
    <div>
      <button onClick={() => addBear(1)}>Add Bear</button>
      <button onClick={eatFish}>Eat Fish</button>
    </div>
  );
}
```
---

### 4. Model Actions as Events, Not Setters

Generic setters like `setUser`, `setLoading`, or `setError` push business logic into UI components and scatter state transitions across your app. Modeling actions as domain events keeps state transitions centralized, predictable, and easier to debug.

#### Avoid

```ts
// Avoid: Low-level setters that force components to orchestrate state
const useCartStore = create((set) => ({
  items: [],
  total: 0,
  setItems: (items) => set({ items }),
  setTotal: (total) => set({ total }),
}));
```

#### Prefer

```ts
// Prefer: Intent-revealing event actions that encapsulate the update logic
type CartItem = { id: string; name: string; price: number };

type CartStore = {
  items: CartItem[];
  total: number;
  actions: {
    itemAdded: (item: CartItem) => void;
    itemRemoved: (id: string) => void;
    cartCleared: () => void;
  };
};

const useCartStore = create<CartStore>((set) => ({
  items: [],
  total: 0,
  actions: {
    itemAdded: (item) =>
      set((state) => ({
        items: [...state.items, item],
        total: state.total + item.price,
      })),
    itemRemoved: (id) =>
      set((state) => {
        const target = state.items.find((i) => i.id === id);
        if (!target) return state;
        return {
          items: state.items.filter((i) => i.id !== id),
          total: state.total - target.price,
        };
      }),
    cartCleared: () => set({ items: [], total: 0 }),
  },
}));
```
---

### 5. Keep Stores Small and Focused (Domain Splitting)

Unlike Redux's single-store convention, Zustand is designed for multiple independent stores. Splitting state by domain prevents a bloated "god store," improves maintainability, and makes code splitting natural.

#### Prefer

```text
src/stores/
├── useAuthStore.ts    # user session, login/logout events
├── useCartStore.ts    # cart items, checkout totals
└── useUIStore.ts      # sidebar open/closed, active modal, theme
```

```ts
// src/stores/useUIStore.ts
const useUIStore = create<UIStore>((set) => ({
  sidebarOpen: false,
  actions: {
    toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  },
}));

export const useSidebarOpen = () => useUIStore((s) => s.sidebarOpen);
export const useUIActions = () => useUIStore((s) => s.actions);
```
---
