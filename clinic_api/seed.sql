USE clinic_management;

INSERT INTO User (userId, name, email, telNum) VALUES
(1, 'Alice Smith', 'alice@mail.com', 812222222),
(2, 'Bob Jones', 'bob@mail.com', NULL),
(3, 'Carol Danvers', 'carol@clinic.com', 814444444),
(4, 'David Banner', 'david@clinic.com', 815555555),
(5, 'Emma Watson', 'emma@clinic.com', 816666666),
(6, 'Frank Castle', 'frank@clinic.com', 817777777);

INSERT INTO Patient (userId, dob, gender, address, emergencyContact) VALUES
(1, '1990-05-12', 'Female', '123 Main St', 811111111),
(2, '1985-11-20', 'Male', '456 Oak Ave', 813333333);

INSERT INTO Staff (userId, salary, hireDate, bossId) VALUES
(3, 15000.00, '2020-01-15', NULL),
(4, 15000.00, '2021-03-10', 3),
(5, 6000.00, '2022-05-01', 3),
(6, 10000.00, '2019-08-01', NULL);

INSERT INTO Management (userId, department, adminLevel) VALUES
(6, 'Ops', 2);

INSERT INTO Specialization (specializationId, specializationName, consultFee) VALUES
(1, 'Cardiology', 150.00);

INSERT INTO Doctor (userId, specializationId) VALUES
(3, 1),
(4, 1);

INSERT INTO Nurse (userId, shiftHours, wardNo) VALUES
(5, 'Night', 1);

INSERT INTO Appointment (aptId, `time`, description, roomNo, patientId, doctorId) VALUES
(1, '2026-10-10 09:00:00', 'Checkup', 101, 1, 3),
(2, '2026-10-10 10:00:00', 'ECG', 101, 2, 3),
(3, '2026-10-11 11:00:00', 'Consultation', 102, 1, 4);
