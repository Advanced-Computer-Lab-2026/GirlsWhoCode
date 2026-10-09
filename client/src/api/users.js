import http from './http.js';

export async function updateUserAccountStatus(userId, accountStatus) {
    return (
        await http.patch(
            `/users/${encodeURIComponent(userId)}/account-status`,
            { accountStatus }
        )
    ).data;
}