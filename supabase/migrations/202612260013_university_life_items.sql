create table if not exists public.university_life_items (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('module','simulation')),
  slug text not null unique,
  title text not null,
  category text not null default '',
  duration text not null default '',
  description text not null default '',
  content jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.university_life_items enable row level security;

drop policy if exists "Admins manage university life items" on public.university_life_items;
drop policy if exists "Published university life items are readable" on public.university_life_items;

create policy "Admins manage university life items"
  on public.university_life_items
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Published university life items are readable"
  on public.university_life_items
  for select to anon, authenticated
  using (active = true or (select private.is_admin()));

grant select on public.university_life_items to anon, authenticated;
grant insert, update, delete on public.university_life_items to authenticated;

insert into public.university_life_items(content_type,slug,title,category,duration,description,content,sort_order,active) values
('module','academic','A university learning week','Academic life','15 min','Understand lectures, course outlines, independent study and weekly learning routines.',jsonb_build_object('lessons',jsonb_build_array('What a course and credit unit mean','How lectures and tutorials work','Turning a course outline into a study plan')),1,true),
('module','assignments','Assignments and assessment','Academic life','12 min','Plan assignments, prepare for continuous assessment and review feedback.',jsonb_build_object('lessons',jsonb_build_array('Read and break down an assignment brief','Plan research and organise your sources','Prepare for tests and semester examinations')),2,true),
('module','campus','Finding your way around campus','Campus life','10 min','Learn how faculties, departments, libraries and student support services fit together.',jsonb_build_object('lessons',jsonb_build_array('Faculty, department and course adviser','Library, ICT centre and student services','Where to ask for help')),3,true),
('module','digital','Digital university skills','Practical skills','15 min','Build confidence with email, learning platforms, online research and file organisation.',jsonb_build_object('lessons',jsonb_build_array('Write a clear academic email','Organise files and use a learning portal','Find and evaluate reliable information')),4,true),
('module','independence','Managing time and money','Practical skills','12 min','Practise a balanced timetable, simple budgeting and responsible decision-making.',jsonb_build_object('lessons',jsonb_build_array('Build a realistic weekly timetable','Plan a simple student budget','Balance study, rest and responsibilities')),5,true),
('module','communication','Communication and teamwork','Campus life','10 min','Prepare for group projects, class presentations and respectful campus communication.',jsonb_build_object('lessons',jsonb_build_array('Contribute to a group project','Prepare a short class presentation','Handle disagreement respectfully')),6,true),
('simulation','lecture','Your first lecture','University life practice','','Choose the most responsible response in a first lecture scenario.',jsonb_build_object('prompt','You receive a course outline. What is the best first step?','options',jsonb_build_array('Ignore it until exams','Read the learning outcomes, topics and assessment dates','Only ask classmates what to study'),'answer',1,'explanation','A course outline explains expectations, topics and assessment deadlines.'),1,true),
('simulation','assignment','An assignment is due','University life practice','','Choose a sensible way to manage an assignment deadline.',jsonb_build_object('prompt','You have one week to submit an assignment. What should you do?','options',jsonb_build_array('Start the night before','Break it into research, drafting and review sessions','Copy an online answer'),'answer',1,'explanation','Breaking work into stages gives you time to research, write and review.'),2,true),
('simulation','support','You need academic help','University life practice','','Choose a responsible way to seek academic support.',jsonb_build_object('prompt','You do not understand a topic after class. What is a responsible next step?','options',jsonb_build_array('Stay silent','Ask the lecturer, tutor or course adviser','Pay someone to complete the work'),'answer',1,'explanation','Lecturers, tutors and course advisers can guide you towards understanding.'),3,true)
on conflict (slug) do nothing;
