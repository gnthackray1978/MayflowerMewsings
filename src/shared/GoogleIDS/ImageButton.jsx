import React from "react";
import ButtonBase from "@mui/material/ButtonBase";
import Avatar from "@mui/material/Avatar";
import {imageButton} from './styles/styles.jsx';

function ImageButton(props) {
  ////console.log('ImageButton');

  //const { classes } = props;

  const classes = imageButton(props.theme);

  return (
      <div className={classes.root}>
          <ButtonBase
              focusRipple
              className={classes.image}
              focusVisibleClassName={classes.focusVisible}
              onClick={props.onClick}
              aria-label="Google account"
              style={{
                width: '100%'
              }}
          >
              <span className={classes.img__overlayInner} />
              <span className={classes.img__overlayOuter} />
              <Avatar src={props.url} alt={props.name || 'Google account'}
                  imgProps={{referrerPolicy: 'no-referrer'}}
                  sx={{width: 40, height: 40, bgcolor: 'primary.main'}}>
                  {props.name ? props.name.charAt(0).toUpperCase() : 'G'}
              </Avatar>
              <span className={classes.imageButton} />
          </ButtonBase>
      </div>
  );
}


export default ImageButton;
