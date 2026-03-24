-- ============================================
-- THE PIT v0.1 — Supabase Database Schema
-- Run this in Supabase SQL Editor
-- ============================================

-- 1. PROFILES TABLE
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  avatar_url TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  nickname TEXT DEFAULT '',
  gender TEXT DEFAULT '' CHECK (gender IN ('', 'male', 'female')),
  balance NUMERIC(12,2) DEFAULT 0.00,
  is_banned BOOLEAN DEFAULT FALSE,
  is_admin BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public profiles are viewable by everyone"
  ON profiles FOR SELECT USING (true);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- 2. LISTINGS TABLE
CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  current_bid NUMERIC(12,2) DEFAULT 0.00,
  highest_bidder_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  min_increment NUMERIC(12,2) DEFAULT 1.00,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE listings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Listings are viewable by everyone"
  ON listings FOR SELECT USING (true);

CREATE POLICY "Authenticated users can create listings"
  ON listings FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Owners and admins can update listings"
  ON listings FOR UPDATE USING (
    auth.uid() = owner_id OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

CREATE POLICY "Owners and admins can delete listings"
  ON listings FOR DELETE USING (
    auth.uid() = owner_id OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- 3. BIDS TABLE
CREATE TABLE IF NOT EXISTS bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID REFERENCES listings(id) ON DELETE CASCADE NOT NULL,
  bidder_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE bids ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Bids are viewable by everyone"
  ON bids FOR SELECT USING (true);

CREATE POLICY "Authenticated users can place bids"
  ON bids FOR INSERT WITH CHECK (auth.uid() = bidder_id);

-- 4. COMMENTS TABLE
CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID REFERENCES listings(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Comments are viewable by everyone"
  ON comments FOR SELECT USING (true);

CREATE POLICY "Authenticated users can add comments"
  ON comments FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can edit own comments"
  ON comments FOR UPDATE USING (auth.uid() = user_id);

-- 5. REPORTS TABLE
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('listing', 'user', 'comment')),
  target_id UUID NOT NULL,
  reason TEXT NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can submit reports"
  ON reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "Admins can view all reports"
  ON reports FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

CREATE POLICY "Admins can update reports"
  ON reports FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- 6. REALTIME PUBLICATION
ALTER PUBLICATION supabase_realtime ADD TABLE listings;
ALTER PUBLICATION supabase_realtime ADD TABLE bids;
ALTER PUBLICATION supabase_realtime ADD TABLE profiles;

-- 6b. ADMIN UPDATE POLICY (allow admin to update any user's profile)
CREATE POLICY "Admins can update any profile"
  ON profiles FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- 7. ADMIN FUNCTION: Add balance to a user (callable via RPC)
CREATE OR REPLACE FUNCTION admin_add_balance(target_user_id UUID, amount NUMERIC)
RETURNS VOID AS $$
BEGIN
  IF (auth.jwt() ->> 'email') != 'abhinavdas2600@gmail.com' THEN
    RAISE EXCEPTION 'Unauthorized: admin only';
  END IF;
  UPDATE profiles SET balance = balance + amount WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. ADMIN FUNCTION: Ban/unban a user
CREATE OR REPLACE FUNCTION admin_toggle_ban(target_user_id UUID, ban_status BOOLEAN)
RETURNS VOID AS $$
BEGIN
  IF (auth.jwt() ->> 'email') != 'abhinavdas2600@gmail.com' THEN
    RAISE EXCEPTION 'Unauthorized: admin only';
  END IF;
  UPDATE profiles SET is_banned = ban_status WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 9. BID FUNCTION: Place a bid with server-side validation
CREATE OR REPLACE FUNCTION place_bid(p_listing_id UUID, p_amount NUMERIC)
RETURNS VOID AS $$
DECLARE
  v_current_bid NUMERIC;
  v_min_increment NUMERIC;
  v_bidder_balance NUMERIC;
  v_owner_id UUID;
  v_is_active BOOLEAN;
BEGIN
  -- Get listing details
  SELECT current_bid, min_increment, owner_id, is_active
    INTO v_current_bid, v_min_increment, v_owner_id, v_is_active
    FROM listings WHERE id = p_listing_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found'; END IF;
  IF NOT v_is_active THEN RAISE EXCEPTION 'Listing is closed'; END IF;
  IF v_owner_id = auth.uid() THEN RAISE EXCEPTION 'Cannot bid on your own listing'; END IF;
  IF p_amount <= v_current_bid THEN RAISE EXCEPTION 'Bid must exceed current bid of %', v_current_bid; END IF;
  IF p_amount < v_current_bid + v_min_increment THEN RAISE EXCEPTION 'Minimum increment is %', v_min_increment; END IF;

  -- Check bidder balance
  SELECT balance INTO v_bidder_balance FROM profiles WHERE id = auth.uid();
  IF v_bidder_balance < p_amount THEN RAISE EXCEPTION 'Insufficient balance'; END IF;

  -- Insert bid
  INSERT INTO bids (listing_id, bidder_id, amount) VALUES (p_listing_id, auth.uid(), p_amount);

  -- Update listing
  UPDATE listings SET current_bid = p_amount, highest_bidder_id = auth.uid() WHERE id = p_listing_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
