/** Shared in-memory domain data — single source of truth for REST and GraphQL. */

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Product {
  id: string;
  name: string;
  price: number;
}

export interface Order {
  id: string;
  amount: number;
  currency: string;
  status: string;
}

export const users: User[] = [
  { id: '1', name: 'Alice', email: 'alice@example.com' },
  { id: '2', name: 'Bob', email: 'bob@example.com' },
  { id: '3', name: 'Carol', email: 'carol@example.com' },
];

export const products: Product[] = [
  { id: '1', name: 'Keyboard', price: 49.99 },
  { id: '2', name: 'Mouse', price: 24.99 },
  { id: '3', name: 'Monitor', price: 199.99 },
];

export const orders: Order[] = [
  { id: '1', amount: 74.98, currency: 'usd', status: 'created' },
  { id: '2', amount: 199.99, currency: 'eur', status: 'shipped' },
];
