// A feature of the app: its name, one line that says what it does, and the area of the app it
// belongs to, which the features file groups it under. Its file is `references/feature-<name>.md`
// in the skill folder.
export interface FeatureDefinition {
  readonly name: string;
  readonly summary: string;
  readonly area: string;
}
