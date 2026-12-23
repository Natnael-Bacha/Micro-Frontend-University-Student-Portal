CREATE DATABASE IF NOT EXISTS auth_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS courses_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS grades_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS payments_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS notification_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS report_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'auth_user'@'%' IDENTIFIED BY 'auth_password';
CREATE USER IF NOT EXISTS 'courses_user'@'%' IDENTIFIED BY 'courses_password';
CREATE USER IF NOT EXISTS 'grades_user'@'%' IDENTIFIED BY 'grades_password';
CREATE USER IF NOT EXISTS 'payments_user'@'%' IDENTIFIED BY 'payments_password';
CREATE USER IF NOT EXISTS 'notification_user'@'%' IDENTIFIED BY 'notification_password';
CREATE USER IF NOT EXISTS 'report_user'@'%' IDENTIFIED BY 'report_password';

GRANT ALL PRIVILEGES ON auth_db.* TO 'auth_user'@'%';
GRANT ALL PRIVILEGES ON courses_db.* TO 'courses_user'@'%';
GRANT ALL PRIVILEGES ON grades_db.* TO 'grades_user'@'%';
GRANT ALL PRIVILEGES ON payments_db.* TO 'payments_user'@'%';
GRANT ALL PRIVILEGES ON notification_db.* TO 'notification_user'@'%';
GRANT ALL PRIVILEGES ON report_db.* TO 'report_user'@'%';

FLUSH PRIVILEGES;
