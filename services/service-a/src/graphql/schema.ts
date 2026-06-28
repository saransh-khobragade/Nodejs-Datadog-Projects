export const typeDefs = /* GraphQL */ `
  type User {
    id: ID!
    name: String!
    email: String!
  }

  type Product {
    id: ID!
    name: String!
    price: Float!
  }

  type Order {
    id: ID!
    amount: Float!
    currency: String!
    status: String!
  }

  type Health {
    status: String!
    timestamp: String!
  }

  input CreateOrderInput {
    amount: Float!
    currency: String
  }

  type Query {
    users: [User!]!
    user(id: ID!): User
    products: [Product!]!
    product(id: ID!): Product
    orders: [Order!]!
  }

  type Mutation {
    createOrder(input: CreateOrderInput!): Order!
  }
`;
