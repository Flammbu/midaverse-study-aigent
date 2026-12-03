CREATE TABLE `usage_ledger` (
  `quotaKey` varchar(191) NOT NULL,
  `windowStartedAt` timestamp NOT NULL,
  `count` bigint unsigned NOT NULL DEFAULT 0,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`quotaKey`),
  KEY `usage_ledger_updated_idx` (`updatedAt`)
);
