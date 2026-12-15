USE clinic_management;

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE MedicalRecord;
TRUNCATE TABLE Appointment;
TRUNCATE TABLE Room;
TRUNCATE TABLE RoomType;
TRUNCATE TABLE Nurse;
TRUNCATE TABLE Ward;
TRUNCATE TABLE Doctor;
TRUNCATE TABLE Specialization;
TRUNCATE TABLE Management;
TRUNCATE TABLE Department;
TRUNCATE TABLE Staff;
TRUNCATE TABLE Patient;
TRUNCATE TABLE `User`;
SET FOREIGN_KEY_CHECKS = 1;

INSERT INTO `User` (userId, name, email, telNum) VALUES
(1, 'Alice Smith', 'alice@mail.com', 628122222222),
(2, 'Bob Jones', 'bob@mail.com', NULL),
(3, 'Carol Danvers', 'carol@clinic.com', 628144444444),
(4, 'David Banner', 'david@clinic.com', 628155555555),
(5, 'Emma Watson', 'emma@clinic.com', 628166666666),
(6, 'Frank Castle', 'frank@clinic.com', 628177777777),
(7, 'Grace Hopper', 'grace@clinic.com', 628188888888),
(8, 'Alan Turing', 'alan@clinic.com', 628199999999);

INSERT INTO Patient (userId, dob, gender, address, emergencyContact) VALUES
(1, '1990-05-12', 'Female', '123 Main St', 628111111111),
(2, '1985-11-20', 'Male', '456 Oak Ave', 628133333333);

INSERT INTO Staff (userId, salary, hireDate, bossId) VALUES
(3, 15000.00, '2020-01-15', NULL),
(4, 15000.00, '2021-03-10', 3),
(5, 6000.00, '2022-05-01', 3),
(6, 10000.00, '2019-08-01', NULL),
(7, 11000.00, '2020-02-01', 6),
(8, 12000.00, '2018-06-01', NULL);

INSERT INTO Department (departmentId, departmentName) VALUES
(1, 'Operations'),
(2, 'Shift Manager'),
(3, 'Administrator');

INSERT INTO Management (userId, departmentId) VALUES
(6, 1),
(7, 2),
(8, 3);

INSERT INTO Specialization (specializationId, specializationName, consultFee) VALUES
(1, 'Cardiology', 150.00);

INSERT INTO Ward (wardNo, wardName, floor) VALUES
(1, 'General Inpatient Ward', 1);

INSERT INTO Nurse (userId, shiftHours, wardNo) VALUES
(5, 'Night', 1);

INSERT INTO RoomType (roomTypeId, roomTypeName) VALUES
(1, 'Consultation & ECG'),
(2, 'Consultation');

INSERT INTO Room (roomNo, roomTypeId, isAvailable) VALUES
(101, 1, 1),
(102, 2, 1);

INSERT INTO Appointment (aptId, patientId, doctorId, roomNo, aptDate, aptHour, description, status, cancelledAt) VALUES
(1, 1, 3, 101, '2026-10-10', '09:00:00', 'Checkup', 'SCHEDULED', NULL),
(2, 2, 3, 101, '2026-10-10', '10:00:00', 'ECG', 'SCHEDULED', NULL),
(3, 1, 4, 102, '2026-10-11', '11:00:00', 'Consultation', 'SCHEDULED', NULL);

INSERT INTO MedicalRecord (recordId, patientId, appointmentId, createdDate, diagnosis, notes) VALUES
(10, 1, 1, '2026-10-10', 'Routine cardiac checkup & follow-up', 'Monitor blood pressure'),
(11, 2, 2, '2026-10-10', 'Palpitations evaluation', 'Baseline ECG ordered');