/**
 * Fixed UUIDv7 ids of the seed records that code and tests refer to by name. Other seed records
 * carry their UUIDv7 inline in seed-data.ts. Route slugs for the same records are in routes.ts.
 */
export const SEED_IDS = {
  user: {
    sakib: "fbba48b2-2f4b-71c2-852a-e4547b919223",
    mina: "86603e95-b58f-7353-903e-3c56fcce8b26",
    jack: "b789b6ff-3b2b-74dd-9db4-00cdeccfc071",
    fahim: "80fe10eb-797f-7828-b06d-91e69b1fe677",
    nusrat: "42658f79-c3f1-798d-911d-14be717e9aa9",
    rafiq: "2e8d6fb1-8073-7972-8e25-ee7458534951",
    rafiqAccount: "8c290c04-5103-7124-ac0c-caddbfdf1814",
    tanvir: "0c3da539-267f-778c-8c59-8bdc5c2daad1",
    tariq: "57bea809-cbd3-73de-8e7d-1c09a0bb7cf7",
  },
  tenant: {
    sst: "67df83d2-b145-7b69-9f54-43ab8bd6e194",
    apex: "b6c2da5d-4c9f-7b61-8cfc-f302e7894e0a",
    meridian: "d649bd6b-dd86-75ce-8903-d18c395a796e",
  },
  office: {
    chittagong: "e3eef246-b288-7ff1-9962-1f637f7de2b7",
    mongla: "a3e72961-d116-7e99-ac14-28c38b8ab549",
    dhaka: "53fc9e80-9d93-7f62-9a2a-90485d2df96a",
    sylhet: "b2660db3-0f05-745d-8aae-7a207def7727",
  },
  department: {
    chittagongOps: "e94053bf-f7af-757c-9d11-d46fa446a27b",
    chittagongLogistics: "6bc740c7-8590-7730-9375-01ed9b4d2f09",
    chittagongSecurity: "b69cf8a2-e0dc-75a6-9a8c-c97e77644fb8",
    chittagongCustoms: "5374f1dc-7946-7289-b2f4-e69d6d460aaa",
    monglaOps: "e1a809f7-fbef-7bdc-8ac8-0edf5444bff3",
    dhakaOps: "9d5303f7-f2d9-7bd5-9312-4be86b580521",
    sylhetOps: "41c6249f-b756-78d2-ad3c-a7d35fa49c3d",
  },
  plan: {
    starter: "384cb504-1e05-7395-9a58-ee0f04870a3d",
    standard: "651f8479-2e68-7dc4-80ca-53a45991942e",
    professional: "2120d679-3788-796b-82d3-a7497d6f776a",
    enterprise: "cb0ea542-7dba-75fc-9dd1-3a225d62e72c",
  },
} as const;
