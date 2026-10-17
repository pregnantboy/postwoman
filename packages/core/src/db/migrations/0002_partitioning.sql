-- pg_partman v5 partitioning for deliveries (monthly by queued_at) and delivery_events (weekly by
-- occurred_at); 0000 declares both PARTITION BY RANGE. architecture.md §5.2, D-040, infra.md §9.
-- Runs as migrator_user: the extension and partman grants come from pg-partman.sql.

-- A partitioned parent has no storage, so the deliveries storage params go on a template table that
-- partman copies to each child. It must exist before create_parent makes the first children.
CREATE TABLE ops.deliveries_template (LIKE public.deliveries);
--> statement-breakpoint
ALTER TABLE ops.deliveries_template SET (
  fillfactor = 85, -- status updates can be HOT
  autovacuum_vacuum_scale_factor = 0.01,
  autovacuum_vacuum_cost_limit = 2000
);
--> statement-breakpoint
SELECT partman.create_parent(
  p_parent_table => 'public.deliveries',
  p_control => 'queued_at',
  p_interval => '1 month',
  p_type => 'range',
  p_premake => 3,
  p_template_table => 'ops.deliveries_template'
);
--> statement-breakpoint
SELECT partman.create_parent(
  p_parent_table => 'public.delivery_events',
  p_control => 'occurred_at',
  p_interval => '1 week',
  p_type => 'range',
  p_premake => 4
);
--> statement-breakpoint
-- Premake counts from now(), not from the newest row, so a quiet spell never leaves inserts in the
-- default partition (whose rows would then block creating that range's partition).
UPDATE partman.part_config SET infinite_time_partitions = true
WHERE parent_table IN ('public.deliveries', 'public.delivery_events');
--> statement-breakpoint
-- Events are kept 30 days; old weekly partitions are dropped, not detached.
UPDATE partman.part_config SET retention = '30 days', retention_keep_table = false
WHERE parent_table = 'public.delivery_events';
--> statement-breakpoint
-- Called hourly by the worker-jobs scheduler as `server_user`, which has no other DDL path. Owned by
-- migrator_user so new children are migrator_user-owned and retention drops work. The function form of
-- run_maintenance, because a SECURITY DEFINER routine can't run transaction control. lock_timeout
-- stops partition DDL queuing behind a long transaction and stalling inserts; it retries next hour.
CREATE FUNCTION ops.run_partition_maintenance() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = partman, pg_temp
SET lock_timeout = '5s'
AS $$
BEGIN
  PERFORM partman.run_maintenance();
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION ops.run_partition_maintenance() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION ops.run_partition_maintenance() TO server_user;
