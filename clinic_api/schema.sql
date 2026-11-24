CREATE DATABASE IF NOT EXISTS clinic_management;
USE clinic_management;

CREATE TABLE User (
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
        FOREIGN KEY (userId) REFERENCES User(userId)
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE Staff (
    userId INT PRIMARY KEY,
    salary DECIMAL(12, 2) NOT NULL,
    hireDate DATE NOT NULL,
    bossId INT NULL,
    CONSTRAINT fk_staff_user
        FOREIGN KEY (userId) REFERENCES User(userId)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_staff_boss
        FOREIGN KEY (bossId) REFERENCES Staff(userId)
        ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE Management (
    userId INT PRIMARY KEY,
    department VARCHAR(100) NOT NULL,
    adminLevel INT NOT NULL,
    CONSTRAINT fk_management_staff
        FOREIGN KEY (userId) REFERENCES Staff(userId)
        ON DELETE CASCADE ON UPDATE CASCADE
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

CREATE TABLE Nurse (
    userId INT PRIMARY KEY,
    shiftHours VARCHAR(50) NOT NULL,
    wardNo INT NOT NULL,
    CONSTRAINT fk_nurse_staff
        FOREIGN KEY (userId) REFERENCES Staff(userId)
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE Appointment (
    aptId INT AUTO_INCREMENT PRIMARY KEY,
    `time` DATETIME NOT NULL,
    description VARCHAR(255) NULL,
    roomNo INT NOT NULL,
    patientId INT NOT NULL,
    doctorId INT NOT NULL,
    CONSTRAINT fk_appointment_patient
        FOREIGN KEY (patientId) REFERENCES Patient(userId)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appointment_doctor
        FOREIGN KEY (doctorId) REFERENCES Doctor(userId)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT uq_doctor_time UNIQUE (doctorId, `time`)
);
