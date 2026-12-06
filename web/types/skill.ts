export type Skill = {
  id: string;
  name: string;
  // Short summary shown in the skills menu
  description: string;
  command: string;
  // Prompt rules StudyBot follows for user-created skills
  instructions?: string;
  isNew?: boolean;
};
