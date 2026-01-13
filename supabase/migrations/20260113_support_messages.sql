-- Support Messages Table
-- Stores user support requests that admins can view and respond to

CREATE TABLE IF NOT EXISTS support_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_email TEXT NOT NULL,
    message_type TEXT NOT NULL CHECK (message_type IN ('bug', 'feedback', 'question')),
    subject TEXT,
    message TEXT NOT NULL,
    app_version TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'resolved', 'closed')),
    admin_notes TEXT,
    resolved_by UUID REFERENCES auth.users(id),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_support_messages_user ON support_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_support_messages_status ON support_messages(status);
CREATE INDEX IF NOT EXISTS idx_support_messages_type ON support_messages(message_type);
CREATE INDEX IF NOT EXISTS idx_support_messages_created ON support_messages(created_at DESC);

-- Enable RLS
ALTER TABLE support_messages ENABLE ROW LEVEL SECURITY;

-- Policies
-- Users can create support messages
CREATE POLICY "Users can create support messages"
    ON support_messages FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- Users can view their own support messages
CREATE POLICY "Users can view own support messages"
    ON support_messages FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Admins can view all support messages
CREATE POLICY "Admins can view all support messages"
    ON support_messages FOR SELECT
    TO authenticated
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

-- Admins can update support messages (for status, notes, etc.)
CREATE POLICY "Admins can update support messages"
    ON support_messages FOR UPDATE
    TO authenticated
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

-- Updated at trigger
CREATE OR REPLACE TRIGGER update_support_messages_updated_at
    BEFORE UPDATE ON support_messages
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE support_messages IS 'User support requests - bugs, feedback, questions';
COMMENT ON COLUMN support_messages.message_type IS 'Type of support request: bug, feedback, or question';
COMMENT ON COLUMN support_messages.status IS 'Current status: pending, in_progress, resolved, closed';
