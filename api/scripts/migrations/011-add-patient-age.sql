ALTER TABLE `patient` ADD COLUMN `age` INT NULL;

UPDATE `patient`
SET `age` = TIMESTAMPDIFF(YEAR, `dateOfBirth`, CURDATE())
WHERE `dateOfBirth` IS NOT NULL;
