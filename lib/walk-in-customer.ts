export const WALK_IN_CUSTOMER_NAME = "Walk-in Customer";

export function getWalkInCustomerKey(shopId: string) {
    return `walk-in:${shopId}`;
}

export function getWalkInCustomerUpsertArgs(shopId: string) {
    const walkInKey = getWalkInCustomerKey(shopId);

    return {
        where: { walkInKey },
        update: {},
        create: {
            shopId,
            name: WALK_IN_CUSTOMER_NAME,
            walkInKey,
        },
    };
}
