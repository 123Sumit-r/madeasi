package com.mediqueue.account;

import java.time.OffsetDateTime;

record EmailVerificationToken(long id,long userId,long emailVersion,String tokenHash,
                              OffsetDateTime createdAt,OffsetDateTime expiresAt,
                              OffsetDateTime usedAt,boolean revoked) {}
