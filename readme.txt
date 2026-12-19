npm run generate:test-token --workspace=@flagship/api-gateway
npm run build --workspace=@flagship/api-gateway
npm run dev --workspace=@flagship/api-gateway
npm run test
npx vitest run tests/internal-service-client.test.ts