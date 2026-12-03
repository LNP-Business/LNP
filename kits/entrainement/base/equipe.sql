-- Kit Entraînement LNP · donner un rôle à une personne déjà invitée dans Supabase Auth (scripts/03-equipe.sh le fait pour vous).
-- Remplacer __EMAIL__ et __ROLE__ (admin, member ou viewer) avant de lancer. Se rejoue sans risque : changer __ROLE__ change le rôle.
--   admin  : les cinq écrans, dont « Entraînement de l'équipe », « Formateur » (Maîtrise de l'offre), et dans le Simulateur
--            « Offres et prospects » et « Réglages » ;
--   member : Découverte, Maîtrise de l'offre, Simulateur, Mes résultats ;
--   viewer : les mêmes écrans que member, résultats gardés aussi ; la différence (lecture seule) ne vaut que dans le CRM de LNP.
-- Le déclencheur members_to_crm (migration 011) crée aussitôt la ligne crm_members (admin → admin, member → sales_lead,
-- viewer → viewer) : c'est elle que lisent les écrans, les règles d'accès aux lignes et la fonction `simulateur`.
insert into public.members (user_id, email, role)
select id, lower(email), '__ROLE__' from auth.users where lower(email) = lower('__EMAIL__')
on conflict (user_id) do update set role = excluded.role;

-- une personne déjà présente dans crm_members garde sa ligne : on aligne son rôle
update crm_members c set role = (case '__ROLE__' when 'admin' then 'admin' when 'viewer' then 'viewer' else 'sales_lead' end)::member_role,
       active = true
  from auth.users u where u.id = c.id and lower(u.email) = lower('__EMAIL__');

select m.email, m.role as role_lnp, c.role as role_crm, c.member_key
  from public.members m join crm_members c on c.id = m.user_id where lower(m.email) = lower('__EMAIL__');
