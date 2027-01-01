-- Music and sound effects sit beside the images of a work.
alter table public.assets drop constraint assets_kind_check,
 add constraint assets_kind_check check(kind in ('portrait','expression','background','cover','media','audio'));
