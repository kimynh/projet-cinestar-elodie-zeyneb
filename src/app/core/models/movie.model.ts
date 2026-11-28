// Types renvoyés par l'API TMDB (seuls les champs utilisés par l'app sont déclarés)

export interface Genre {
  id: number;
  name: string;
}

export interface Movie {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  vote_average: number;
  genre_ids?: number[];
  genres?: Genre[];
  runtime?: number;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

// Vidéo d'un film (bande-annonce, teaser…), hébergée sur YouTube la plupart du temps
export interface Video {
  key: string;
  site: string;
  type: string;
  official: boolean;
}
