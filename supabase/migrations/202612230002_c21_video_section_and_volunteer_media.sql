-- Additive migration: YouTube "video" section type and media-library photos for volunteer profiles.

alter table public.cms_site_sections drop constraint if exists cms_site_sections_section_type_check;
alter table public.cms_site_sections add constraint cms_site_sections_section_type_check
  check (section_type in ('header_nav','hero','content_block','media_gallery','cta','faq','footer','video'));

-- Volunteer photos may come from the consent-gated media library; an external image_url remains optional.
alter table public.volunteer_profiles add column media_asset_id uuid references public.media_assets(id) on delete set null;
alter table public.volunteer_profiles alter column image_url drop not null;
alter table public.volunteer_profiles add constraint volunteer_profiles_has_image check (image_url is not null or media_asset_id is not null);
