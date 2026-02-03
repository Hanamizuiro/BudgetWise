-- ============================================================================
-- Error Logs Table Migration
-- ============================================================================
-- Purpose: Store error logs for custom analytics and debugging
-- This provides FREE unlimited error storage using your existing Supabase plan
--
-- Benefits over paid services:
-- - No monthly error limits
-- - Full control over data retention
-- - Custom analytics and querying
-- - GDPR compliant (your data, your control)
-- ============================================================================

-- Create error_logs table
CREATE TABLE IF NOT EXISTS public.error_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    
    -- Error details
    error_message TEXT NOT NULL,
    error_stack TEXT,
    error_name VARCHAR(255) NOT NULL DEFAULT 'Error',
    severity VARCHAR(20) NOT NULL DEFAULT 'error' CHECK (severity IN ('fatal', 'error', 'warning', 'info', 'debug')),
    
    -- Context
    component VARCHAR(255),
    action VARCHAR(255),
    screen VARCHAR(255),
    
    -- User tracking (nullable for anonymous errors)
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Device info (JSONB for flexibility)
    device_info JSONB NOT NULL DEFAULT '{}',
    
    -- App info
    app_version VARCHAR(50) NOT NULL,
    
    -- Additional metadata
    metadata JSONB DEFAULT '{}',
    
    -- Sync tracking
    synced_to_sentry BOOLEAN DEFAULT FALSE,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Indexing for common queries
    CONSTRAINT error_logs_severity_check CHECK (severity IN ('fatal', 'error', 'warning', 'info', 'debug'))
);

-- ============================================================================
-- Indexes for Performance
-- ============================================================================

-- Index for filtering by severity (most common query)
CREATE INDEX IF NOT EXISTS idx_error_logs_severity ON public.error_logs(severity);

-- Index for filtering by user
CREATE INDEX IF NOT EXISTS idx_error_logs_user_id ON public.error_logs(user_id);

-- Index for time-based queries (e.g., errors in last 24 hours)
CREATE INDEX IF NOT EXISTS idx_error_logs_created_at ON public.error_logs(created_at DESC);

-- Composite index for dashboard queries
CREATE INDEX IF NOT EXISTS idx_error_logs_severity_created ON public.error_logs(severity, created_at DESC);

-- Index for component/screen filtering
CREATE INDEX IF NOT EXISTS idx_error_logs_component ON public.error_logs(component);
CREATE INDEX IF NOT EXISTS idx_error_logs_screen ON public.error_logs(screen);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

-- Enable RLS
ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can INSERT (for anonymous error logging)
CREATE POLICY "Anyone can insert error logs"
ON public.error_logs
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- Policy: Authenticated users can view their own errors
CREATE POLICY "Users can view own error logs"
ON public.error_logs
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- Policy: Service role has full access (for admin dashboards)
-- Note: Service role bypasses RLS by default

-- ============================================================================
-- Helpful Views for Analytics
-- ============================================================================

-- View: Error summary by severity (last 7 days)
CREATE OR REPLACE VIEW public.error_summary_7d AS
SELECT 
    severity,
    COUNT(*) as count,
    COUNT(DISTINCT user_id) as affected_users,
    COUNT(DISTINCT component) as affected_components,
    MAX(created_at) as last_occurrence
FROM public.error_logs
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY severity
ORDER BY 
    CASE severity 
        WHEN 'fatal' THEN 1 
        WHEN 'error' THEN 2 
        WHEN 'warning' THEN 3 
        WHEN 'info' THEN 4 
        WHEN 'debug' THEN 5 
    END;

-- View: Top errors by frequency (last 24 hours)
CREATE OR REPLACE VIEW public.top_errors_24h AS
SELECT 
    error_name,
    error_message,
    component,
    severity,
    COUNT(*) as occurrence_count,
    COUNT(DISTINCT user_id) as affected_users,
    MIN(created_at) as first_seen,
    MAX(created_at) as last_seen
FROM public.error_logs
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY error_name, error_message, component, severity
ORDER BY occurrence_count DESC
LIMIT 20;

-- View: Error trends by hour (last 24 hours)
CREATE OR REPLACE VIEW public.error_trends_hourly AS
SELECT 
    date_trunc('hour', created_at) as hour,
    severity,
    COUNT(*) as count
FROM public.error_logs
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY date_trunc('hour', created_at), severity
ORDER BY hour DESC;

-- ============================================================================
-- Cleanup Function (Optional - for data retention)
-- ============================================================================

-- Function to delete old error logs (keeps last 30 days by default)
CREATE OR REPLACE FUNCTION public.cleanup_old_error_logs(days_to_keep INTEGER DEFAULT 30)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM public.error_logs
    WHERE created_at < NOW() - (days_to_keep || ' days')::INTERVAL;
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    RETURN deleted_count;
END;
$$;

-- Grant execute to service role only
REVOKE ALL ON FUNCTION public.cleanup_old_error_logs FROM PUBLIC;

-- ============================================================================
-- Comments for Documentation
-- ============================================================================

COMMENT ON TABLE public.error_logs IS 'Application error logs for debugging and analytics. Free unlimited storage alternative to paid error tracking services.';
COMMENT ON COLUMN public.error_logs.severity IS 'Error severity: fatal, error, warning, info, debug';
COMMENT ON COLUMN public.error_logs.device_info IS 'JSON object containing platform, OS version, device model, etc.';
COMMENT ON COLUMN public.error_logs.metadata IS 'Additional context as JSON (component stack, custom data, etc.)';
COMMENT ON COLUMN public.error_logs.synced_to_sentry IS 'Whether this error was also sent to Sentry';
COMMENT ON VIEW public.error_summary_7d IS 'Summary of errors by severity for the last 7 days';
COMMENT ON VIEW public.top_errors_24h IS 'Most frequent errors in the last 24 hours';
COMMENT ON VIEW public.error_trends_hourly IS 'Hourly error counts for trend analysis';
