CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, email varchar(254) UNIQUE NOT NULL CHECK(email=lower(email)), password_hash text NOT NULL,
 role text NOT NULL CHECK(role IN ('donor','requester','organizer','admin')), phone varchar(25) NOT NULL, district varchar(80) NOT NULL, is_active boolean NOT NULL DEFAULT true,
 token_version integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE donor_profiles (
 user_id uuid PRIMARY KEY REFERENCES users(id), blood_group text NOT NULL CHECK(blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
 last_donation_date date, available boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE blood_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requester_id uuid NOT NULL REFERENCES users(id), patient_name varchar(120) NOT NULL,
 blood_group text NOT NULL CHECK(blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')), bags integer NOT NULL CHECK(bags BETWEEN 1 AND 100),
 fulfilled_bags integer NOT NULL DEFAULT 0 CHECK(fulfilled_bags>=0 AND fulfilled_bags<=bags), hospital_name varchar(160) NOT NULL, hospital_address varchar(300) NOT NULL,
 district varchar(80) NOT NULL, required_date date NOT NULL, contact_phone varchar(25) NOT NULL, description text NOT NULL DEFAULT '', urgency text NOT NULL CHECK(urgency IN ('normal','urgent','critical')),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','in_progress','completed','closed','rejected')),
 verification_status text NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('pending','verified','rejected')), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE donation_responses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE, donor_id uuid NOT NULL REFERENCES donor_profiles(user_id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','cancelled','donated','confirmed')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(request_id,donor_id)
);
CREATE TABLE blood_camps (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organizer_id uuid NOT NULL REFERENCES users(id), name varchar(160) NOT NULL, description text NOT NULL DEFAULT '', venue varchar(240) NOT NULL,
 district varchar(80) NOT NULL, date date NOT NULL, start_time time NOT NULL, end_time time NOT NULL CHECK(end_time>start_time),
 status text NOT NULL DEFAULT 'upcoming' CHECK(status IN ('upcoming','completed','cancelled')), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE camp_slots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), camp_id uuid NOT NULL REFERENCES blood_camps(id) ON DELETE CASCADE, start_time time NOT NULL, end_time time NOT NULL CHECK(end_time>start_time),
 capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 1000), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(camp_id,start_time)
);
CREATE TABLE camp_bookings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slot_id uuid NOT NULL REFERENCES camp_slots(id), donor_id uuid NOT NULL REFERENCES donor_profiles(user_id),
 status text NOT NULL DEFAULT 'booked' CHECK(status IN ('booked','cancelled','attended','donated')), attended boolean NOT NULL DEFAULT false,
 recorded_by uuid REFERENCES users(id), recorded_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(slot_id,donor_id)
);
CREATE TABLE donation_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), donor_id uuid NOT NULL REFERENCES donor_profiles(user_id), response_id uuid UNIQUE REFERENCES donation_responses(id), booking_id uuid UNIQUE REFERENCES camp_bookings(id),
 donation_date date NOT NULL, blood_group text NOT NULL CHECK(blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')), district varchar(80) NOT NULL, bags integer NOT NULL DEFAULT 1 CHECK(bags=1),
 confirmed_by uuid NOT NULL REFERENCES users(id), confirmed_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((response_id IS NOT NULL)::integer+(booking_id IS NOT NULL)::integer=1), UNIQUE(donor_id,donation_date)
);
CREATE TABLE request_verifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE, admin_id uuid NOT NULL REFERENCES users(id),
 status text NOT NULL CHECK(status IN ('verified','rejected')), reason text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX users_district_role_idx ON users(lower(district),role);
CREATE INDEX requests_matching_idx ON blood_requests(lower(district),blood_group,status,required_date);
CREATE INDEX responses_donor_idx ON donation_responses(donor_id);
CREATE INDEX camps_date_idx ON blood_camps(date,status);
CREATE INDEX bookings_donor_idx ON camp_bookings(donor_id);
CREATE INDEX donations_date_idx ON donation_records(donation_date);
CREATE INDEX slots_camp_idx ON camp_slots(camp_id);
CREATE INDEX verifications_request_idx ON request_verifications(request_id);
