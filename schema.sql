-- Run this in your Supabase SQL Editor to set up the database

-- Create profiles table (since auth.users is managed by Supabase)
create table public.profiles (
  id uuid references auth.users on delete cascade not null primary key,
  email text unique not null,
  name text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Automatically create a profile when a new user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, new.raw_user_meta_data->>'name');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Create friends table
-- user1_id is the requester, user2_id is the receiver
create table public.friends (
  id uuid default gen_random_uuid() primary key,
  user1_id uuid references public.profiles(id) on delete cascade not null,
  user2_id uuid references public.profiles(id) on delete cascade not null,
  status text check (status in ('pending', 'accepted')) default 'pending',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (user1_id, user2_id)
);

-- Create messages table
create table public.messages (
  id uuid default gen_random_uuid() primary key,
  sender_id uuid references public.profiles(id) on delete cascade not null,
  receiver_id uuid references public.profiles(id) on delete cascade not null,
  content text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.friends enable row level security;
alter table public.messages enable row level security;

-- Policies for profiles
create policy "Profiles are viewable by everyone" on public.profiles for select using (true);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);

-- Policies for friends
create policy "Users can view their own friend records" on public.friends for select using (auth.uid() = user1_id or auth.uid() = user2_id);
create policy "Users can create friend requests" on public.friends for insert with check (auth.uid() = user1_id);
create policy "Users can update friend requests sent to them" on public.friends for update using (auth.uid() = user2_id);

-- Policies for messages
create policy "Users can view their own messages" on public.messages for select using (auth.uid() = sender_id or auth.uid() = receiver_id);
create policy "Users can insert messages" on public.messages for insert with check (auth.uid() = sender_id);

-- Enable publication for realtime (important for instant messaging)
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.friends;
