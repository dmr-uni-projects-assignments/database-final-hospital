DROP DATABASE IF EXISTS clinic_management;
CREATE DATABASE clinic_management;
USE clinic_management;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS MedicalRecord;
DROP TABLE IF EXISTS Appointment;
DROP TABLE IF EXISTS Room;
DROP TABLE IF EXISTS RoomType;
DROP TABLE IF EXISTS Nurse;
DROP TABLE IF EXISTS Ward;
DROP TABLE IF EXISTS Doctor;
DROP TABLE IF EXISTS Specialization;
DROP TABLE IF EXISTS Management;
DROP TABLE IF EXISTS Department;
DROP TABLE IF EXISTS Staff;
DROP TABLE IF EXISTS Patient;
DROP TABLE IF EXISTS `User`;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE `User` (
    userId INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    telNum BIGINT NULL
);

CREATE TABLE Patient (
    userId INT PRIMARY KEY,
    dob DATE NOT NULL,
    gender VARCHAR(20) NOT NULL,
    address VARCHAR(255) NOT NULL,
    emergencyContact BIGINT NOT NULL,
    CONSTRAINT fk_patient_user
        FOREIGN KEY (userId) REFERENCES `User`(userId)
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE Staff (
    userId INT PRIMARY KEY,
    salary DECIMAL(12, 2) NOT NULL,
    hireDate DATE NOT NULL,
    bossId INT NULL,
    CONSTRAINT fk_staff_user
        FOREIGN KEY (userId) REFERENCES `User`(userId)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_boss
        FOREIGN KEY (bossId) REFERENCES Staff(userId)
        ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE Department (
    departmentId INT AUTO_INCREMENT PRIMARY KEY,
    departmentName VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE Management (
    userId INT PRIMARY KEY,
    departmentId INT NOT NULL,
    adminLevel INT NOT NULL,
    roleTitle VARCHAR(100) NULL,
    CONSTRAINT fk_management_staff
        FOREIGN KEY (userId) REFERENCES Staff(userId)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_management_department
        FOREIGN KEY (departmentId) REFERENCES Department(departmentId)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE Specialization (
    specializationId INT AUTO_INCREMENT PRIMARY KEY,
    specializationName VARCHAR(100) NOT NULL UNIQUE,
    consultFee DECIMAL(10, 2) NOT NULL
);

CREATE TABLE Doctor (
    userId INT PRIMARY KEY,
    specializationId INT NOT NULL,
    CONSTRAINT fk_doctor_staff
        FOREIGN KEY (userId) REFERENCES Staff(userId)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_doctor_specialization
        FOREIGN KEY (specializationId) REFERENCES Specialization(specializationId)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE Ward (
    wardNo INT PRIMARY KEY,
    wardName VARCHAR(120) NOT NULL UNIQUE,
    floor INT NOT NULL
);

CREATE TABLE Nurse (
    userId INT PRIMARY KEY,
    shiftHours VARCHAR(50) NOT NULL,
    wardNo INT NOT NULL,
    CONSTRAINT fk_nurse_staff
        FOREIGN KEY (userId) REFERENCES Staff(userId)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_nurse_ward
        FOREIGN KEY (wardNo) REFERENCES Ward(wardNo)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE RoomType (
    roomTypeId INT AUTO_INCREMENT PRIMARY KEY,
    roomTypeName VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE Room (
    roomNo INT PRIMARY KEY,
    roomTypeId INT NOT NULL,
    isAvailable TINYINT(1) NOT NULL DEFAULT 1,
    CONSTRAINT fk_room_type
        FOREIGN KEY (roomTypeId) REFERENCES RoomType(roomTypeId)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE Appointment (
    aptId INT AUTO_INCREMENT PRIMARY KEY,
    patientId INT NOT NULL,
    doctorId INT NOT NULL,
    roomNo INT NOT NULL,
    aptDate DATE NOT NULL,
    aptHour TIME NOT NULL,
    description VARCHAR(255) NULL,
    status ENUM('SCHEDULED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    cancelledAt DATETIME NULL,
    activeRoomDate DATE GENERATED ALWAYS AS (IF(status = 'SCHEDULED', aptDate, NULL)) STORED,
    activeRoomHour TIME GENERATED ALWAYS AS (IF(status = 'SCHEDULED', aptHour, NULL)) STORED,
    activeDoctorDate DATE GENERATED ALWAYS AS (IF(status = 'SCHEDULED', aptDate, NULL)) STORED,
    activeDoctorHour TIME GENERATED ALWAYS AS (IF(status = 'SCHEDULED', aptHour, NULL)) STORED,
    CONSTRAINT fk_apt_patient
        FOREIGN KEY (patientId) REFERENCES Patient(userId)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_apt_doctor
        FOREIGN KEY (doctorId) REFERENCES Doctor(userId)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_apt_room
        FOREIGN KEY (roomNo) REFERENCES Room(roomNo)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hourly_slot
        CHECK (MINUTE(aptHour) = 0 AND SECOND(aptHour) = 0),
    CONSTRAINT uq_room_hourly_slot
        UNIQUE KEY (roomNo, activeRoomDate, activeRoomHour),
    CONSTRAINT uq_doctor_hourly_slot
        UNIQUE KEY (doctorId, activeDoctorDate, activeDoctorHour)
);

CREATE TABLE MedicalRecord (
    recordId INT AUTO_INCREMENT PRIMARY KEY,
    patientId INT NOT NULL,
    appointmentId INT NULL,
    createdDate DATE NOT NULL,
    diagnosis VARCHAR(255) NOT NULL,
    notes TEXT NULL,
    CONSTRAINT fk_medical_record_patient
        FOREIGN KEY (patientId) REFERENCES Patient(userId)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_medical_record_appointment
        FOREIGN KEY (appointmentId) REFERENCES Appointment(aptId)
        ON DELETE SET NULL ON UPDATE CASCADE
);