package com.mediqueue.account;

import java.time.OffsetDateTime;

record PasswordResetToken(long id,long userId,String email,String tokenHash,OffsetDateTime createdAt,
                          OffsetDateTime expiresAt,OffsetDateTime usedAt,boolean revoked) {}
